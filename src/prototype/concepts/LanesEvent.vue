<template>
  <!--
    Lanes, event mode: one lane with a LOCKER checkpoint. Events aren't direct: posts are
    encrypted on the host's device, kept in the locker on our server until it's deleted, and
    every attendee fetches them from there. Attendees are a count and anonymous dots, never lanes.
  -->
  <EventPresenter v-if="view === 'presenter'" :event="event" />
  <EventAttendee v-else-if="view === 'attendee'" :event="event" />
  <EventHost v-else :event="event" />
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import type { EventView, ProtoEvent } from "../mock-event";
import EventAttendee from "./lanes/EventAttendee.vue";
import EventHost from "./lanes/EventHost.vue";
import EventPresenter from "./lanes/EventPresenter.vue";

export default defineComponent({
  components: { EventAttendee, EventHost, EventPresenter },
  props: {
    event: { type: Object as PropType<ProtoEvent>, required: true },
    view: { type: String as PropType<EventView>, required: true },
  },
});
</script>
