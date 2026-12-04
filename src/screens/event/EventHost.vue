<template>
  <div ref="root" class="ev-host" :class="[expanded ? 'expanded' : 'compact', { 'sheet-open': sheetShown }]">
    <!-- Deleted: replaces everything -->
    <section v-if="deleted" class="full-panel" data-test="event-deleted">
      <div class="gone-pic" aria-hidden="true">
        <EventStage variant="compact" centre-label="You" phase="expired" :capacity="limits.maxAttendees" />
      </div>
      <h1 ref="goneHead" tabindex="-1">{{ deletedByMe ? "Event deleted" : "Event ended" }}</h1>
      <p v-if="!deletedByMe && endReason" data-test="end-reason">{{ endReason }}</p>
      <p v-else>Every post and file is gone.</p>
      <div class="row-btns">
        <button type="button" class="btn primary" data-test="leave-event" @click="$emit('leave')">Leave</button>
      </div>
    </section>

    <!-- One-time: save your host link -->
    <section v-else-if="!saved" class="full-panel save" aria-labelledby="save-title" data-test="save-host-link">
      <div class="save-pic" aria-hidden="true">
        <EventStage variant="compact" centre-label="You" :phase="phase" :attendees="state.attendees" :capacity="limits.maxAttendees" :kept="kept" :live-files="liveFiles" />
      </div>
      <h1 id="save-title">Save your host link</h1>
      <p>The only way back in. It can’t be sent again.</p>
      <div class="field">
        <input ref="hostField" class="link-field" readonly :value="hostLink" aria-label="Host link" data-test="host-link" @focus="selectAll" />
        <div class="row-btns">
          <button type="button" class="btn" data-test="save-copy" @click="copyHost">
            <PIcon :name="hostCopied ? 'check' : 'copy'" :size="16" />{{ hostCopied ? "Copied" : "Copy" }}
          </button>
          <button v-if="canShare" type="button" class="btn" data-test="save-share" @click="shareHost"><PIcon name="open" :size="16" />Share</button>
        </div>
        <p v-if="copyFailed" class="warn-line" role="alert">Couldn’t copy. Copy the selected link.</p>
      </div>
      <p class="warn-line"><PIcon name="alert" :size="18" />Anyone with it can post as you.</p>
      <label class="check"><input v-model="savedTick" type="checkbox" data-test="save-tick" /> Saved</label>
      <button type="button" class="btn primary wide" :disabled="!canContinue" data-test="save-continue" @click="markSaved">Continue</button>
    </section>

    <template v-else>
      <div class="main">
      <!-- Expanded: the event panel on the left -->
      <aside v-if="expanded && state.host" class="panel" aria-label="Event">
        <EventPanel v-bind="panelProps" @present="present" @manage="openManage" @settings="openSettings" @notify="notify" />
      </aside>

      <!-- Feed first: header, a thin board strip, then the posts in a centred column with the composer under them -->
      <section class="sky-col" aria-label="Your event" data-test="posts-col">
        <header class="bar">
          <div class="title">
            <h1 class="pd-caps" data-test="event-title">{{ title }}</h1>
          </div>
          <button v-if="!expanded && state.host" ref="panelBtn" type="button" class="event-btn pd-caps" aria-haspopup="dialog" data-test="open-panel" @click="sheet = true">
            <PIcon name="qr" :size="18" /> Event
          </button>
          <!-- Settings live in the panel; without host rights there is no panel, so they stay here -->
          <button v-if="!state.host" type="button" class="icon-btn" aria-label="Settings" data-test="settings" @click="$emit('settings')"><PIcon name="settings" :size="20" /></button>
          <button v-if="!state.host" type="button" class="event-btn pd-caps" data-test="leave-event" @click="leave">Leave</button>
        </header>

        <div class="stage-box pd-grid">
          <EventStage variant="line" centre-label="You" :phase="phase" :attendees="state.attendees" :capacity="limits.maxAttendees"
            :kept="kept" :live-files="liveFiles" :upload="upload" :refused-key="refusedKey" />
        </div>

        <div class="feed pd-circuit">
        <div class="list" data-test="posts">
          <EmptyBoard v-if="!timeline.items.length" label="No posts yet" data-test="empty" />
          <PasteCard v-for="e in timeline.items" :key="e.id" :entry="e" :names="NAMES" hide-sender quiet-sent data-test="post" @open="viewing = $event" @retry="retry" />
        </div>
        </div>

        <!-- The status line docks just above the composer -->
        <div class="toast-dock"><StatusToast :text="toastText" data-test="event-notice" /></div>

        <!-- Kept mounted through reconnects and resizes so the draft survives -->
        <div class="composer-slot">
          <Composer v-if="phase !== 'ended'" label="Post" :send="post" :blocked="blocked" :show-blocked="false" :max-bytes="fileLimit"
            :file-note="liveFiles ? 'Files are live only: people who join later miss them.' : ''" @result="onResult" />
          <div v-else class="ended-box" role="status" data-test="ended">
            <PIcon name="lock" :size="18" /><span><b>Ended.</b> Nothing more can be posted.<template v-if="expiry && !expiry.urgent"> {{ expiry.text }}</template></span>
          </div>
        </div>
      </section>
      </div>

      <!-- Status strip: one line along the bottom. Left: the event's state. Right: only what needs attention now. -->
      <footer class="status-strip" data-test="status-strip">
        <p class="st-left" role="status" data-test="event-status">
          <Led :state="led" data-test="event-led" />
          <template v-if="state.status === 'connected' && (phase === 'live' || phase === 'ended')"><CountFade :value="state.attendees" :width="3" /> connected</template>
          <template v-else>{{ statusRest }}</template>
          <button v-if="state.status === 'reconnecting' || state.status === 'refused'" type="button" class="st-action" data-test="retry-now"
            @click="session.retryNow()">Try now</button>
        </p>
        <p v-if="expiry && expiry.urgent" class="st-item" data-test="expires"><PIcon name="alert" :size="14" />{{ expiry.text }}</p>
        <p v-if="usageWarning" class="st-item" data-test="usage-warning"><PIcon name="alert" :size="14" />{{ usageWarning }}</p>
      </footer>
    </template>

    <!-- Phone: the panel in a sheet -->
    <div v-if="sheetShown" class="scrim bottom" @click.self="closeSheet">
      <div v-trap-focus class="sheet pd-cut pd-cut-open-bottom" role="dialog" aria-label="Event" aria-modal="true" data-test="panel-sheet">
        <MountHoles />
        <div class="sheet-head pd-pads"><b class="pd-caps">Event</b><button type="button" class="icon-btn" aria-label="Close" @click="closeSheet"><PIcon name="x" :size="20" /></button></div>
        <EventPanel v-bind="panelProps" @present="present" @manage="openManage" @settings="openSettings" @notify="notify" />
      </div>
    </div>

    <!-- Manage: the rare actions, one tap away. A dialog when wide, a bottom sheet on a phone. -->
    <div v-if="manageShown" class="scrim" :class="{ bottom: !expanded }" @click.self="closeManage">
      <div v-trap-focus ref="manageBox" class="pd-cut" :class="expanded ? 'dialog manage' : 'sheet pd-cut-open-bottom'" role="dialog" aria-modal="true"
        aria-label="Manage event" tabindex="-1" data-test="manage-sheet">
        <MountHoles />
        <div class="sheet-head pd-pads"><b class="pd-caps">Manage</b><button type="button" class="icon-btn" aria-label="Close" @click="closeManage"><PIcon name="x" :size="20" /></button></div>
        <EventManage v-bind="manageProps" @phone="openPhone" @end="ask('end')" @delete="ask('delete')" @leave="leave" @notify="notify" />
      </div>
    </div>

    <!-- Confirmations: focus starts on Cancel -->
    <div v-if="confirming" class="scrim" @click.self="confirming = null" @keydown.esc="confirming = null">
      <div v-trap-focus class="dialog pd-cut" role="alertdialog" aria-modal="true" aria-labelledby="cf-title" aria-describedby="cf-body" data-test="confirm">
        <MountHoles />
        <template v-if="confirming === 'end'">
          <h2 id="cf-title">End the event?</h2>
          <p id="cf-body">Posting stops. Deleted <b>{{ endDeletes }}</b>. Can’t be restarted.</p>
          <div class="row-btns end">
            <button ref="cancel" type="button" class="btn" data-test="confirm-cancel" @click="confirming = null">Cancel</button>
            <button type="button" class="btn primary" data-test="confirm-end" @click="doEnd">End event</button>
          </div>
        </template>
        <template v-else-if="confirming === 'leave'">
          <h2 id="cf-title">Leave and stop posting?</h2>
          <div class="row-btns end">
            <button ref="cancel" type="button" class="btn" data-test="confirm-cancel" @click="confirming = null">Cancel</button>
            <button type="button" class="btn primary" data-test="confirm-leave" @click="$emit('leave')">Leave</button>
          </div>
        </template>
        <template v-else>
          <h2 id="cf-title">Delete the event now?</h2>
          <p id="cf-body">Deletes every post and file now. Can’t be undone.</p>
          <div class="row-btns end">
            <button ref="cancel" type="button" class="btn" data-test="confirm-cancel" @click="confirming = null">Cancel</button>
            <button type="button" class="btn destructive" data-test="confirm-delete" @click="doDelete">Delete</button>
          </div>
        </template>
      </div>
    </div>

    <!-- Post from your phone: a private reveal, never on the projector -->
    <div v-if="phone" class="scrim" @click.self="closePhone" @keydown.esc="closePhone">
      <div v-trap-focus ref="phoneDialog" class="dialog phone pd-cut" role="dialog" aria-modal="true" aria-labelledby="ph-title" tabindex="-1" data-test="phone-dialog">
        <MountHoles />
        <h2 id="ph-title">Post from your phone</h2>
        <template v-if="phone === 'warn'">
          <p class="warn-line"><PIcon name="alert" :size="18" />Host link. Anyone who scans it can post as you.</p>
          <div class="row-btns end">
            <button type="button" class="btn" @click="closePhone">Cancel</button>
            <button type="button" class="btn primary" data-test="phone-reveal" @click="revealPhone">Show the code</button>
          </div>
        </template>
        <template v-else>
          <div class="phone-qr" data-test="phone-qr"><PQr :value="hostLink" label="QR code for your host link" /></div>
          <p class="fine">Hides in <span class="pd-readout" data-test="phone-left">{{ clock(phoneLeft) }}</span></p>
          <BoardMeter :used="phoneLeft" :max="PHONE_SECONDS" label="Hides in" :text="`${phoneLeft} seconds`" />
          <div class="row-btns end"><button type="button" class="btn" @click="closePhone">Done</button></div>
        </template>
      </div>
    </div>

    <div v-if="viewing && viewingUrl" class="viewer" role="dialog" aria-label="Image viewer" @click.self="viewing = null" @keydown.esc="viewing = null">
      <button type="button" class="viewer-close" aria-label="Close" @click="viewing = null"><PIcon name="x" :size="22" /></button>
      <img :src="viewingUrl" :alt="viewing.paste.text_content" />
    </div>

    <!-- Same-tab projector view -->
    <div v-if="presenting" class="presenting">
      <EventPresenter :attendee-link="attendeeLink" :name="link.name ? title : ''" :phase="phase" :attendees="state.attendees" :capacity="limits.maxAttendees"
        :kept="kept" :live-files="liveFiles" :expires-at="state.expiresAt" :reconnecting="state.status !== 'connected'"
        @close="presenting = false" />
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import { trapFocus } from "../../ui/trapFocus";
import Composer from "../../ui/Composer.vue";
import PasteCard from "../../ui/PasteCard.vue";
import PIcon from "../../ui/PIcon.vue";
import PQr from "../../ui/PQr.vue";
import type { EventConnectionState } from "../../events/connection";
import { attendeeLink, eventLink, type EventLink } from "../../events/links";
import type { EventSession } from "../../events/session";
import { planLimits, type PlanLimits } from "../../../shared/plans";
import type { Paste, SendResult } from "../../pastes/types";
import type { Timeline } from "../../timeline/timeline";
import type { TimelineEntry } from "../../timeline/types";
import { formatBytes } from "../../utils/index";
import BoardMeter from "../../ui/board/BoardMeter.vue";
import EmptyBoard from "../../ui/board/EmptyBoard.vue";
import Led, { type LedState } from "../../ui/board/Led.vue";
import MountHoles from "../../ui/board/MountHoles.vue";
import StatusToast from "../../ui/board/StatusToast.vue";
import { clock } from "../../ui/board/readout";
import CountFade from "./CountFade.vue";
import { eventLed, ledRest } from "./eventLed";
import EventManage from "./EventManage.vue";
import EventPanel from "./EventPanel.vue";
import EventPresenter from "./EventPresenter.vue";
import EventStage, { type StageUpload } from "./EventStage.vue";
import { EVENT_PEER, postToEvent } from "./hostPost";
import { endDeletesAt, endReasonText, eventTitle, expiryLine, isDeleted, postTitle, statusLine, usageRows, whenLabel, type UsageRow } from "./wording";

const NAMES = { [EVENT_PEER]: "Event" };
/** How long the host link's QR stays up for a phone. */
const PHONE_SECONDS = 60;
/** How long a copy result stays on the status line. */
const TOAST_MS = 3000;

/** Remembered per event: the host saved the host link, so the first-run step doesn't come back. */
export const savedKey = (eventId: string) => `pd-event-saved:${eventId}`;

function readSaved(eventId: string): boolean {
  try {
    return localStorage.getItem(savedKey(eventId)) === "1";
  } catch {
    return false;
  }
}

/** A listed paste back to the paste it was (for posting again): drops the local blob URL. */
function toPaste(entry: TimelineEntry): Paste {
  const p = entry.paste;
  if (p.paste_type === "image" || p.paste_type === "file") {
    return { id: p.id, live_paste: true, paste_type: p.paste_type, text_content: p.text_content, file_name: p.file_name, file_type: p.file_type, file_size: p.file_size, file_buffer: p.file_buffer };
  }
  return { id: p.id, live_paste: true, paste_type: p.paste_type, text_content: p.text_content };
}

export default defineComponent({
  directives: { trapFocus },
  components: { BoardMeter, Composer, CountFade, EmptyBoard, EventManage, EventPanel, EventPresenter, EventStage, Led, MountHoles, PasteCard, PIcon, PQr, StatusToast },
  props: {
    link: { type: Object as PropType<EventLink>, required: true },
    session: { type: Object as PropType<EventSession>, required: true },
    timeline: { type: Object as PropType<Timeline>, required: true },
    origin: { type: String, required: true },
  },
  emits: ["leave", "settings"],
  data() {
    return {
      NAMES,
      PHONE_SECONDS,
      width: 0,
      now: Date.now(),
      saved: readSaved(this.link.eventId),
      sheet: false,
      manage: false,
      confirming: null as "end" | "delete" | "leave" | null,
      phone: null as "warn" | "shown" | null,
      phoneLeft: PHONE_SECONDS,
      /** A transient message for the status line (copy results); the event's own notice shows when there is none. */
      toast: "",
      presenting: false,
      hostCopied: false,
      copyFailed: false,
      shared: false,
      savedTick: false,
      refusedKey: 0,
      /** This device pressed Delete (otherwise the event ran out, or was removed). */
      deletedByMe: false,
      viewing: null as TimelineEntry | null,
      canShare: typeof navigator !== "undefined" && typeof navigator.share === "function",
      observer: null as ResizeObserver | null,
      timers: { tick: 0, phone: 0, toast: 0 } as Record<"tick" | "phone" | "toast", ReturnType<typeof setInterval> | 0>,
    };
  },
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
    phase(): "live" | "ended" | "expired" | null {
      return this.deleted ? "expired" : this.state.event;
    },
    deleted(): boolean {
      return isDeleted(this.state);
    },
    endReason(): string {
      return endReasonText(this.state.endReason);
    },
    liveFiles(): boolean {
      return this.state.files === "live";
    },
    fileLimit(): number {
      return this.liveFiles ? this.limits.maxLiveFileSize : this.limits.maxFileSize;
    },
    /** A named event's name as words, or "Event". */
    title(): string {
      return eventTitle(this.link);
    },
    hostLink(): string {
      return eventLink(this.origin, this.link);
    },
    attendeeLink(): string {
      return attendeeLink(this.origin, this.link);
    },
    status(): string {
      return statusLine(this.state, "host");
    },
    led(): LedState {
      return eventLed(this.state);
    },
    statusRest(): string {
      return ledRest(this.state, "host");
    },
    toastText(): string {
      return this.toast || this.state.notice;
    },
    manageShown(): boolean {
      return this.manage && this.saved && !this.deleted && this.state.host;
    },
    /** A limit almost reached (posts or places), for the main screen; the meters themselves stay in Manage. */
    usageWarning(): string {
      return this.rows.find((r) => r.warn)?.warning ?? "";
    },
    sheetShown(): boolean {
      return this.sheet && !this.expanded && this.saved && !this.deleted && this.state.host;
    },
    expiry(): { text: string; urgent: boolean } | null {
      return expiryLine(this.state, this.limits, this.now);
    },
    /** Posts the event keeps: not ones that failed, and not files shared live. */
    kept(): number {
      return this.timeline.items.filter((e) => {
        if (e.delivery?.[EVENT_PEER]?.state === "failed") return false;
        return !(this.liveFiles && (e.paste.paste_type === "image" || e.paste.paste_type === "file"));
      }).length;
    },
    rows(): UsageRow[] {
      return usageRows({ posts: this.timeline.items.length, attendees: this.state.attendees, plan: this.limits });
    },
    storageNote(): string {
      return this.liveFiles
        ? `Live sharing · up to ${formatBytes(this.limits.maxEventStorage, 0)} · use not reported`
        : `Storage · up to ${formatBytes(this.limits.maxEventStorage, 0)} · use not reported`;
    },
    panelProps(): { attendeeLink: string; ended: boolean } {
      return { attendeeLink: this.attendeeLink, ended: this.phase === "ended" };
    },
    manageProps(): { hostLink: string; liveFiles: boolean; ended: boolean; canManage: boolean; rows: UsageRow[]; storageNote: string; expiry: string } {
      return {
        hostLink: this.hostLink,
        liveFiles: this.liveFiles,
        ended: this.phase === "ended",
        canManage: this.state.host && this.state.status === "connected" && !this.deleted,
        rows: this.rows,
        storageNote: this.storageNote,
        expiry: this.expiry?.text ?? "",
      };
    },
    /** The host's newest post still on its way to the event. */
    upload(): StageUpload | null {
      const entry = this.timeline.items.find((e) => {
        const d = e.delivery?.[EVENT_PEER];
        return e.from === "me" && (d?.state === "sending" || d?.state === "waiting");
      });
      const d = entry?.delivery?.[EVENT_PEER];
      if (!entry || !d) return null;
      const file = entry.paste.paste_type === "image" || entry.paste.paste_type === "file";
      return { title: postTitle(entry.paste), bytes: d.bytes, total: d.total, stored: file && !this.liveFiles };
    },
    latest(): TimelineEntry | null {
      return this.timeline.items.find((e) => {
        const d = e.delivery?.[EVENT_PEER];
        return !d || d.state === "sent";
      }) ?? null;
    },
    blocked(): string | null {
      if (this.session.connected) return null;
      if (this.state.status === "connected" && !this.state.host) return "Not the host";
      return this.status || "Not connected";
    },
    canContinue(): boolean {
      return this.hostCopied || this.shared || this.savedTick;
    },
    endDeletes(): string {
      return whenLabel(endDeletesAt(this.state.expiresAt, this.limits, this.now));
    },
    viewingUrl(): string {
      const p = this.viewing?.paste;
      return p && p.paste_type === "image" ? p.file_url : "";
    },
  },
  watch: {
    deleted(gone: boolean) {
      if (!gone) return;
      this.presenting = false;
      this.confirming = null;
      this.sheet = false;
      this.manage = false;
      this.closePhone();
      this.$nextTick(() => (this.$refs.goneHead as HTMLElement | undefined)?.focus());
    },
  },
  mounted() {
    if (typeof ResizeObserver !== "undefined") {
      this.observer = new ResizeObserver(([entry]) => {
        if (entry) this.width = entry.contentRect.width;
      });
      this.observer.observe(this.$refs.root as HTMLElement);
    }
    this.timers.tick = setInterval(() => (this.now = Date.now()), 30_000);
    addEventListener("keydown", this.onKey);
  },
  beforeUnmount() {
    this.observer?.disconnect();
    if (this.timers.tick) clearInterval(this.timers.tick);
    if (this.timers.phone) clearInterval(this.timers.phone);
    if (this.timers.toast) clearTimeout(this.timers.toast);
    removeEventListener("keydown", this.onKey);
  },
  methods: {
    clock,
    /** Shows a transient message on the status line. */
    notify(text: string) {
      this.toast = text;
      if (this.timers.toast) clearTimeout(this.timers.toast);
      this.timers.toast = setTimeout(() => {
        this.toast = "";
        this.timers.toast = 0;
      }, TOAST_MS);
    },
    post(paste: Paste) {
      return postToEvent(this.session, this.timeline, paste);
    },
    onResult(result: SendResult) {
      if (result !== "sent" && result !== "empty") this.refusedKey++;
    },
    async retry(entry: TimelineEntry) {
      const result = await this.post(toPaste(entry));
      this.onResult(result);
    },
    markSaved() {
      this.saved = true;
      try {
        localStorage.setItem(savedKey(this.link.eventId), "1");
      } catch {
        /* private mode: asked again next visit */
      }
    },
    present() {
      this.sheet = false;
      this.presenting = true;
    },
    /** Closes the phone sheet and puts focus back on the button that opened it. */
    closeSheet() {
      this.sheet = false;
      this.$nextTick(() => (this.$refs.panelBtn as HTMLElement | undefined)?.focus());
    },
    openSettings() {
      this.sheet = false;
      this.$emit("settings");
    },
    openManage() {
      this.sheet = false;
      this.manage = true;
      this.$nextTick(() => (this.$refs.manageBox as HTMLElement | undefined)?.focus());
    },
    /** Closes Manage and puts focus back on what opened it: the panel's button, or the phone's Event button. */
    closeManage() {
      this.manage = false;
      this.$nextTick(() => {
        const root = this.$refs.root as HTMLElement | undefined;
        const btn = root?.querySelector<HTMLElement>("aside.panel [data-test=manage]") ?? (this.$refs.panelBtn as HTMLElement | undefined);
        btn?.focus();
      });
    },
    onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && this.manageShown && !this.confirming && !this.phone) {
        e.preventDefault();
        this.closeManage();
        return;
      }
      // Escape closes the sheet from anywhere while it's open.
      if (e.key === "Escape" && this.sheetShown && !this.confirming && !this.phone && !this.viewing) {
        e.preventDefault();
        this.closeSheet();
        return;
      }
      if (this.presenting || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
      if (e.key.toLowerCase() !== "p") return;
      if (!this.saved || this.deleted || !this.state.host || this.phase === "ended" || this.confirming || this.phone) return;
      e.preventDefault();
      this.present();
    },
    /** Leaving doesn't end the event; it only asks while a post is still going up. */
    leave() {
      if (this.upload) this.ask("leave");
      else this.$emit("leave");
    },
    ask(which: "end" | "delete" | "leave") {
      this.sheet = false;
      this.manage = false;
      this.confirming = which;
      this.$nextTick(() => (this.$refs.cancel as HTMLElement | undefined)?.focus());
    },
    doEnd() {
      this.confirming = null;
      this.session.end();
    },
    doDelete() {
      this.confirming = null;
      this.presenting = false;
      this.deletedByMe = this.session.deleteEvent();
    },
    openPhone() {
      this.sheet = false;
      this.manage = false;
      this.phone = "warn";
      this.$nextTick(() => (this.$refs.phoneDialog as HTMLElement | undefined)?.focus());
    },
    revealPhone() {
      this.phone = "shown";
      this.phoneLeft = PHONE_SECONDS;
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
        await navigator.clipboard.writeText(this.hostLink);
        this.hostCopied = true;
      } catch {
        this.copyFailed = true;
        (this.$refs.hostField as HTMLInputElement | undefined)?.select();
      }
    },
    shareHost() {
      void navigator
        .share({ url: this.hostLink, title: "My Paste Deck host link" })
        .then(() => (this.shared = true))
        .catch(() => {});
    },
  },
});
</script>

<style scoped>
.ev-host {
  height: 100%;
  display: flex;
  flex-direction: column;
  position: relative;
  overflow: hidden;
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
  font-family: var(--pd-font-ui);
}
.main {
  flex: 1;
  min-height: 0;
  display: flex;
}
.compact .main {
  flex-direction: column;
}
/* The status strip: thin, plain text (the LED carries the colour), state on the left, warnings on the right. */
.status-strip {
  flex: none;
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 30px;
  padding: 0 var(--pd-size-margin, 16px) env(safe-area-inset-bottom);
  border-top: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-bg);
  font-family: var(--pd-font-mono);
  font-size: 12px;
  line-height: 16px;
  color: var(--pd-color-text-secondary);
  font-variant-numeric: tabular-nums;
}
.expanded .status-strip {
  padding-left: 24px;
  padding-right: 24px;
}
.status-strip p {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  white-space: nowrap;
}
.st-left {
  margin-right: auto !important;
}
.st-item {
  color: var(--pd-color-text);
}
.st-item :deep(svg) {
  flex: none;
  color: var(--pd-color-warning);
}
.st-action {
  min-height: 24px;
  padding: 0 8px;
  margin-left: 4px;
  border: 1px solid var(--pd-color-border-strong);
  background: transparent;
  color: var(--pd-color-text);
  font: inherit;
  cursor: pointer;
}
/* The strip takes the bottom edge, so the composer above it doesn't pad for the home indicator. */
.composer-slot :deep(.composer) {
  padding-bottom: 8px;
}
h1 {
  margin: 0;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-title-size, 28px);
  line-height: var(--pd-type-title-line, 34px);
  font-weight: 600;
}
.compact h1 {
  font-size: 22px;
  line-height: 28px;
}
.fine {
  margin: 0;
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
}

/* Regions on the base surface, divided by strong rules */
.panel {
  width: 296px;
  flex: none;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  padding: 24px 20px 24px 24px;
  border-right: 1px solid var(--pd-color-border-strong);
}
.sky-col {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  position: relative;
  /* Feed first: a centred 720px reading column; the list still scrolls at the screen's edge. */
  --gutter: max(var(--pd-size-margin, 16px), calc((100% - 720px) / 2));
}
.compact .sky-col {
  flex: 1;
}
/* With the phone sheet open, the status line docks along the screen's bottom edge, over the sheet. */
.compact.sheet-open .sky-col,
.compact.sheet-open .toast-dock {
  position: static;
}
.bar {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: calc(env(safe-area-inset-top) + 14px) var(--pd-size-margin, 16px) 4px;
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
.bar h1 {
  letter-spacing: 0.12em;
}
.event-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: var(--pd-size-target, 44px);
  padding: 0 14px;
  border: 1px solid var(--pd-color-border);
  background: transparent;
  font-weight: 650;
  cursor: pointer;
  flex: none;
}
.icon-btn {
  width: var(--pd-size-target, 44px);
  height: var(--pd-size-target, 44px);
  flex: none;
  border: 0;
  background: none;
  display: grid;
  place-items: center;
  cursor: pointer;
}
/* The board as one thin row: you, the locker with its kept count, who's connected. */
.stage-box {
  position: relative;
  flex: none;
  height: 44px;
  margin: 6px var(--gutter) 0;
}
.expanded .stage-box {
  margin-top: 10px;
}
/* The feed sits on a faint circuit board (pd-circuit) so the posts stand off it; the board stays still as they scroll. */
.feed {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  margin-top: 10px;
  border-top: 1px solid var(--pd-color-border);
}
.list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding: 20px var(--gutter);
}
.list > * {
  flex: none;
}
.toast-dock {
  position: relative;
  flex: none;
  height: 0;
  margin: 0 var(--gutter);
}
.composer-slot {
  flex: none;
}
/* Wide: the composer sits under the posts at the column's width; on a phone it spans the screen. */
.expanded .composer-slot {
  padding: 0 calc(var(--gutter) - var(--pd-size-margin, 16px));
}
.ended-box {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  margin: 0;
  padding: 14px var(--pd-size-margin, 16px);
  border-top: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-bg);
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

/* Full panels */
.full-panel {
  margin: auto;
  width: min(460px, 100% - 32px);
  display: flex;
  flex-direction: column;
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
  border: 1px solid var(--pd-color-border);
  background: var(--pd-color-surface-sunken);
}
.link-field {
  width: 100%;
  border: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-bg);
  padding: 10px;
  font: 12px/1.4 ui-monospace, "SF Mono", monospace;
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
  min-height: var(--pd-size-target, 44px);
  font-size: var(--pd-type-footnote-size);
}
.check input {
  width: 20px;
  height: 20px;
  accent-color: var(--pd-color-text);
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
.btn.destructive {
  background: var(--pd-color-danger);
  border-color: var(--pd-color-danger);
  color: var(--pd-color-bg);
}
.btn.wide {
  width: 100%;
}
.btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* Overlays: overlay surface, strong border, no shadow */
.scrim {
  position: absolute;
  inset: 0;
  z-index: 20;
  background: color-mix(in srgb, var(--pd-color-bg) 70%, transparent);
  display: grid;
  place-items: center;
  padding: 16px;
}
.scrim.bottom {
  place-items: end stretch;
  padding: 0;
}
.sheet {
  --legend-bg: var(--pd-color-surface-overlay);
  position: relative;
  max-height: 88%;
  overflow-y: auto;
  padding: 0 var(--pd-size-margin, 16px) calc(20px + env(safe-area-inset-bottom));
  background: var(--pd-color-surface-overlay);
  border-top: 1px solid var(--pd-color-border-strong);
}
.sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  position: sticky;
  top: 0;
  z-index: 3;
  padding-top: 10px;
  background: var(--pd-color-surface-overlay);
  border-bottom: 1px solid var(--pd-color-border-subtle);
}
.sheet-head b {
  font-size: 12px;
  font-weight: 700;
}
.dialog {
  position: relative;
  width: min(420px, 100%);
  padding: 20px;
  background: var(--pd-color-surface-overlay);
  border: 1px solid var(--pd-color-border-strong);
  display: flex;
  flex-direction: column;
  gap: 12px;
  outline: none;
}
.dialog.manage {
  width: min(440px, 100%);
  max-height: 88%;
  overflow-y: auto;
  padding-top: 0;
  gap: 0;
}
.dialog h2 {
  margin: 0;
  font-size: var(--pd-type-headline-size, 17px);
}
.dialog p {
  margin: 0;
  color: var(--pd-color-text-secondary);
}
.phone-qr {
  width: min(240px, 70%);
  align-self: center;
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
.presenting {
  position: absolute;
  inset: 0;
  z-index: 40;
}
</style>
