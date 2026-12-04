<template>
  <div class="w-full flex flex-col gap-3 px-5 pt-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0">
        <p class="font-semibold">{{ state.host ? "Your event" : "Event" }}</p>
        <p data-test="event-status" role="status" class="text-xs opacity-70">
          {{ statusText }}
          <button v-if="state.status === 'reconnecting' || state.status === 'refused'" data-test="retry-now" type="button"
            class="underline font-medium ml-1" @click="$emit('retry')">Try now</button>
        </p>
        <p class="text-xs opacity-70 flex gap-3">
          <a v-if="reportHref && !state.host" data-test="report-event" :href="reportHref" class="underline">Report this event</a>
          <a data-test="acceptable-use" href="/acceptable-use.html" target="_blank" rel="noopener" class="underline">Acceptable use</a>
        </p>
        <p v-if="state.notice" data-test="event-notice" role="alert" class="text-xs text-red-700">{{ state.notice }}</p>
        <p v-if="state.expiresAt && !expired" data-test="expires" class="text-xs opacity-70">
          {{ state.event === "live" ? "If the host doesn't end it, everything here is deleted" : "Everything here is deleted" }}
          {{ expiresText }}.
        </p>
        <p v-if="unreadable" data-test="unreadable" role="alert" class="text-xs text-red-700">
          {{ unreadable }} {{ unreadable === 1 ? "post" : "posts" }} couldn't be opened. Check that you opened the full link you were given.
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button v-if="canManage && state.event === 'live'" data-test="end-event" type="button"
          class="bg-btn-color rounded-full px-4 py-2 text-sm shadow" @click="$emit('end')">
          End event
        </button>
        <button v-if="canManage" data-test="delete-event" type="button"
          class="bg-primary-light text-red-700 rounded-full px-4 py-2 text-sm shadow" @click="confirmDelete">
          Delete now
        </button>
        <button data-test="leave-event" type="button" class="bg-primary-light rounded-full px-4 py-2 text-sm shadow"
          @click="$emit('leave')">
          Leave
        </button>
      </div>
    </div>

    <div v-if="state.host && !expired" class="flex flex-wrap items-center gap-4 bg-base-color rounded-2xl p-4">
      <!-- The SVG is generated locally from our own link. -->
      <div data-test="qr" class="w-32 h-32 shrink-0 bg-white rounded-xl p-1" aria-label="QR code of the attendee link"
        v-html="qrSvg"></div>
      <div class="flex flex-col gap-2 min-w-0 flex-1">
        <label for="attendee-link" class="text-sm font-medium">Attendee link</label>
        <div class="flex gap-2">
          <input id="attendee-link" data-test="attendee-link" readonly :value="attendeeLink"
            class="flex-1 min-w-0 bg-primary-color rounded-xl px-3 py-2 text-xs font-mono" @focus="selectAll" />
          <button data-test="copy-attendee-link" type="button" class="bg-btn-color rounded-xl px-3 text-sm"
            @click="copyLink">
            {{ copied ? "Copied" : copyFailed ? "Couldn't copy. Select the link and copy it" : "Copy" }}
          </button>
        </div>
        <p v-if="state.files === 'live'" data-test="live-files" class="text-xs opacity-70">
          Files are shared live only: they reach people connected when you send them, and aren't kept for later.
        </p>
        <p data-test="host-warning" class="text-xs opacity-70">
          Keep the link in your address bar private: anyone with it can post here.
        </p>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import QRCode from "qrcode";
import type { EventConnectionState } from "../../events/connection";
import { eventLink, type EventLink } from "../../events/links";

const STATUS: Record<string, string> = {
  connecting: "Connecting…",
  reconnecting: "Reconnecting…",
  closed: "Left the event",
  "wrong-host-link": "This host link isn't valid for this event.",
  "not-found": "This event doesn't exist, or it ended more than 30 days ago.",
  full: "This event is full. Try again later.",
  expired: "This event's resources have expired.",
};

/** Why an expired event ended, as the event said. */
const END_REASONS: Record<string, string> = {
  deleted: "The host deleted this event and everything in it.",
  "timed-out": "This event's time is up: its posts and files have been deleted.",
  "taken-down": "This event was taken down for breaking the acceptable use rules.",
};

export default defineComponent({
  props: {
    link: { type: Object as PropType<EventLink>, required: true },
    /** The page's origin, for the attendee link. */
    origin: { type: String, required: true },
    state: { type: Object as PropType<EventConnectionState>, required: true },
    /** Where reports go; no report link without one. */
    /** Posts that couldn't be decrypted with this link. */
    unreadable: { type: Number, default: 0 },
    reportEmail: { type: String as PropType<string | null>, default: null },
  },
  emits: ["leave", "end", "delete", "retry"],
  data() {
    return { qrSvg: "", copied: false, copyFailed: false };
  },
  computed: {
    /** A report names the event by id only: the key stays in the reporter's link. */
    reportHref(): string {
      if (!this.reportEmail) return "";
      const subject = `Report: Paste Deck event ${this.link.eventId}`;
      const body = `Event id: ${this.link.eventId}\n\nWhat's wrong with this event?\n\n(If you want us to see what was posted, you can paste the full link you were given.)`;
      return `mailto:${this.reportEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    },
    expired(): boolean {
      return this.state.status === "expired" || this.state.event === "expired";
    },
    canManage(): boolean {
      return this.state.host && this.state.status === "connected" && !this.expired;
    },
    attendeeLink(): string {
      return eventLink(this.origin, { eventId: this.link.eventId, key: this.link.key });
    },
    qrSource(): string {
      return this.state.host ? this.attendeeLink : "";
    },
    statusText(): string {
      if (this.expired) return END_REASONS[this.state.endReason ?? ""] ?? STATUS.expired ?? "";
      if (this.state.status === "refused") {
        return this.state.refusal === "not-allowed"
          ? "This site isn't allowed to open events. Open Paste Deck from its own address."
          : "Too many connection attempts from this network. Try again in a minute.";
      }
      if (this.state.status === "reconnecting" && this.state.attempt > 1) return `Reconnecting (attempt ${this.state.attempt})…`;
      if (this.state.status !== "connected") return STATUS[this.state.status] ?? "";
      const watching = `${this.state.attendees} watching`;
      return this.state.event === "live" ? `Live · ${watching}` : `Ended · ${watching}`;
    },
    expiresText(): string {
      const at = this.state.expiresAt ?? 0;
      return new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    },
  },
  watch: {
    /** Draw the QR code once host rights are confirmed (the welcome arrives after mounting). */
    qrSource: {
      immediate: true,
      async handler(link: string) {
        this.qrSvg = link ? await QRCode.toString(link, { type: "svg", margin: 1, errorCorrectionLevel: "M" }) : "";
      },
    },
  },
  methods: {
    confirmDelete() {
      if (window.confirm("Delete every post and file in this event now? This can't be undone.")) this.$emit("delete");
    },
    async copyLink() {
      try {
        await navigator.clipboard.writeText(this.attendeeLink);
        this.copied = true;
        setTimeout(() => (this.copied = false), 1500);
      } catch {
        this.copyFailed = true;
        setTimeout(() => (this.copyFailed = false), 4000);
      }
    },
    selectAll(event: Event) {
      (event.target as HTMLInputElement).select();
    },
  },
});
</script>
