<template>
  <div class="app">
    <RoomScreen v-if="session" :key="state" :code="room.code" :nearby="false" :session="session" :timeline="timeline" :device-name="room.deviceName"
      can-post :shared="null" @leave="() => {}" @settings="() => {}" />
    <!-- Dev chrome, not part of the design under test -->
    <div class="dev-toggle" role="radiogroup" aria-label="Test data">
      <button v-for="s in states" :key="s" type="button" role="radio" :aria-checked="s === state ? 'true' : 'false'" :class="{ on: s === state }" @click="go(s)">
        {{ LABELS[s] }}
      </button>
    </div>
  </div>
</template>

<script lang="ts">
/** Dev only: the room screen with fixture data, switched at the data boundary (`?data=`). */
import { defineComponent, markRaw } from "vue";
import RoomScreen from "../screens/RoomScreen.vue";
import { createTimeline } from "../timeline/timeline";
import { MAX_KEPT_PASTES } from "../pastes/limits";
import { PASTE_CHANNEL } from "../room/channel";
import type { RoomSession } from "../room/session";
import { DATA_STATES, devRoom, fakeSession, fillTimeline, type DataState } from "./worstData";

const LABELS: Record<DataState, string> = { demo: "Demo data", worst: "Worst case", empty: "Empty", one: "One", many: "100 rows" };

function readState(): DataState {
  const v = new URLSearchParams(location.search).get("data");
  return (DATA_STATES as readonly string[]).includes(v ?? "") ? (v as DataState) : "demo";
}

export default defineComponent({
  components: { RoomScreen },
  provide() {
    return { [PASTE_CHANNEL]: () => this.session ?? undefined };
  },
  data: () => ({
    state: readState(),
    states: DATA_STATES,
    LABELS,
    timeline: createTimeline({ max: MAX_KEPT_PASTES }),
    session: null as RoomSession | null,
  }),
  computed: {
    room() {
      return devRoom(this.state);
    },
  },
  created() {
    void this.load();
  },
  methods: {
    async load() {
      this.session = markRaw(fakeSession(this.room));
      await fillTimeline(this.timeline, this.room, this.state);
    },
    go(s: DataState) {
      const url = new URL(location.href);
      url.searchParams.set("data", s);
      history.replaceState(null, "", url);
      this.state = s;
      void this.load();
    },
  },
});
</script>

<style scoped>
.dev-toggle {
  position: fixed;
  left: 50%;
  top: 8px;
  transform: translateX(-50%);
  max-width: calc(100vw - 16px);
  overflow-x: auto;
  z-index: 9999;
  display: flex;
  gap: 2px;
  padding: 3px;
  background: #d4d4d8;
  border-radius: 999px;
  font: 12px/1 system-ui, sans-serif;
}
.dev-toggle button {
  border: 0;
  background: transparent;
  color: #3f3f46;
  padding: 6px 10px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
}
.dev-toggle button.on {
  background: #fff;
  color: #18181b;
}
</style>
