<template>
  <div class="event-screen">
    <!-- Final states: nothing to show but why, and a way out -->
    <section v-if="final" class="full-panel" :data-test="`event-${state.status}`">
      <h1 ref="finalHead" tabindex="-1">{{ final.title }}</h1>
      <div class="row-btns">
        <a v-if="state.status === 'wrong-host-link'" class="btn" :href="attendeeLink" data-test="open-as-attendee">Open as attendee</a>
        <button v-if="state.status === 'full'" type="button" class="btn" data-test="retry-now" @click="session.retryNow()">Try again</button>
        <button type="button" class="btn primary" data-test="leave-event" @click="$emit('leave')">Leave</button>
      </div>
    </section>

    <EventHost v-else-if="link.hostToken" :link="link" :session="session" :timeline="timeline" :origin="origin"
      @leave="$emit('leave')" @settings="$emit('settings')" />
    <EventAttendee v-else :link="link" :session="session" :timeline="timeline" :report-email="reportEmail"
      @leave="$emit('leave')" @settings="$emit('settings')" />
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import type { EventConnectionState } from "../events/connection";
import { eventLink, type EventLink } from "../events/links";
import type { EventSession } from "../events/session";
import type { Timeline } from "../timeline/timeline";
import EventAttendee from "./event/EventAttendee.vue";
import EventHost from "./event/EventHost.vue";

const FINAL: Partial<Record<EventConnectionState["status"], string>> = {
  "wrong-host-link": "Host link doesn't match",
  "not-found": "No event at this link",
  full: "Full · try again soon",
};

/**
 * An event: the host's screen (link with a host token) or the attendee feed. The projector view
 * opens from the host screen. The app adds every decrypted post to `timeline` (from "host");
 * the host screen lists its own posts first, so their echo isn't listed twice.
 */
export default defineComponent({
  components: { EventAttendee, EventHost },
  props: {
    link: { type: Object as PropType<EventLink>, required: true },
    session: { type: Object as PropType<EventSession>, required: true },
    timeline: { type: Object as PropType<Timeline>, required: true },
    origin: { type: String, required: true },
    reportEmail: { type: String as PropType<string | null>, default: null },
  },
  emits: ["leave", "settings"],
  computed: {
    state(): EventConnectionState {
      return this.session.state;
    },
    final(): { title: string } | null {
      const title = FINAL[this.state.status];
      return title ? { title } : null;
    },
    attendeeLink(): string {
      return eventLink(this.origin, { eventId: this.link.eventId, key: this.link.key });
    },
  },
  watch: {
    final(now: { title: string } | null) {
      if (now) this.$nextTick(() => (this.$refs.finalHead as HTMLElement | undefined)?.focus());
    },
  },
});
</script>

<style scoped>
.event-screen {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
}
.event-screen > * {
  flex: 1;
  min-height: 0;
}
.full-panel {
  flex: none;
  margin: auto;
  width: min(440px, 100% - 32px);
  display: flex;
  flex-direction: column;
  gap: 16px;
}
h1 {
  margin: 0;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-title-size, 28px);
  line-height: var(--pd-type-title-line, 34px);
  font-weight: 600;
}
h1:focus {
  outline: none;
}
.row-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.btn {
  display: inline-flex;
  align-items: center;
  min-height: var(--pd-size-target, 44px);
  padding: 0 16px;
  border: 1px solid var(--pd-color-border);
  background: transparent;
  color: inherit;
  font-weight: 650;
  text-decoration: none;
  cursor: pointer;
}
.btn.primary {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  border-color: var(--pd-color-surface-inverse);
}
</style>
