<template>
  <div class="w-full flex flex-col gap-3 px-5 pt-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0">
        <p class="font-semibold">{{ state.host ? "Your event" : "Event" }}</p>
        <p data-test="event-status" role="status" class="text-xs opacity-70">{{ statusText }}</p>
        <p v-if="state.expiresAt" data-test="expires" class="text-xs opacity-70">
          Everything here is deleted {{ expiresText }}.
        </p>
      </div>
      <button data-test="leave-event" type="button" class="bg-primary-light rounded-full px-4 py-2 text-sm shadow"
        @click="$emit('leave')">
        Leave
      </button>
    </div>

    <div v-if="state.host" class="flex flex-wrap items-center gap-4 bg-base-color rounded-2xl p-4">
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
            {{ copied ? "Copied" : "Copy" }}
          </button>
        </div>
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
  "not-found": "This event doesn't exist.",
  full: "This event is full. Try again later.",
};

export default defineComponent({
  props: {
    link: { type: Object as PropType<EventLink>, required: true },
    /** The page's origin, for the attendee link. */
    origin: { type: String, required: true },
    state: { type: Object as PropType<EventConnectionState>, required: true },
  },
  emits: ["leave"],
  data() {
    return { qrSvg: "", copied: false };
  },
  computed: {
    attendeeLink(): string {
      return eventLink(this.origin, { eventId: this.link.eventId, key: this.link.key });
    },
    qrSource(): string {
      return this.state.host ? this.attendeeLink : "";
    },
    statusText(): string {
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
    async copyLink() {
      await navigator.clipboard.writeText(this.attendeeLink);
      this.copied = true;
      setTimeout(() => (this.copied = false), 1500);
    },
    selectAll(event: Event) {
      (event.target as HTMLInputElement).select();
    },
  },
});
</script>
