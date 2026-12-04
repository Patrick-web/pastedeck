<template>
  <EventPresenter v-if="view === 'presenter'" :event="event" />
  <EventAttendee v-else-if="view === 'attendee'" :event="event" />
  <EventHost v-else :event="event" />
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import type { EventView, ProtoEvent } from "../mock-event";
import EventAttendee from "./orbit/EventAttendee.vue";
import EventHost from "./orbit/EventHost.vue";
import EventPresenter from "./orbit/EventPresenter.vue";

/**
 * Orbit, event mode. The host sits in the middle; the locker (our server's encrypted store)
 * is the one body on the inner orbit; the audience is anonymous dots on the outer rings.
 */
export default defineComponent({
  components: { EventAttendee, EventHost, EventPresenter },
  props: {
    event: { type: Object as PropType<ProtoEvent>, required: true },
    view: { type: String as PropType<EventView>, required: true },
  },
});
</script>
