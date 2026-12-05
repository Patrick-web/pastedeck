<template>
  <main class="start">
    <!-- The board: your device wired to empty slots. Left half on wide screens, a strip on top on phones. -->
    <div class="art pd-grid"><StartBoard /></div>

    <div class="side">
      <div class="col">
        <header class="head">
          <h1>Paste Deck</h1>
          <p class="tag">Send anything between your devices.</p>
        </header>

        <p v-if="note" class="note" role="status" data-test="start-note">{{ note }}</p>

        <!-- Naming a new room or event (random words to keep or change) -->
        <form v-if="naming" class="stack" data-test="new-name-form" @submit.prevent="submitName">
          <WordInput ref="name" v-model="nameWords" data-test="new-name" :label="naming === 'room' ? 'New room' : 'Host an event'"
            :invalid="!!nameError" @submit="submitName" />
          <p v-if="suggested" class="fine" data-test="name-hint">Random words. Type your own, or keep them.</p>
          <div class="row">
            <button type="button" class="btn" data-test="reroll" aria-label="New random words" title="New random words" @click="reroll">
              <PIcon name="dice" :size="18" />
            </button>
            <button type="button" class="btn" data-test="cancel-name" @click="naming = null">Cancel</button>
            <button type="submit" class="btn primary grow" data-test="name-go" :disabled="naming === 'event' && hosting">
              {{ naming === "room" ? "Open" : hosting ? "Creating…" : "Host" }}
            </button>
          </div>
          <p v-if="nameError" data-test="name-error" role="alert" class="error">{{ nameError }}</p>
          <template v-if="naming === 'event'">
            <p v-if="hostError" data-test="host-error" role="alert" class="error">{{ hostError }}</p>
            <a data-test="acceptable-use" class="fine" href="/acceptable-use.html" target="_blank" rel="noopener">Acceptable use</a>
          </template>
        </form>

        <!-- Joining an event by its name, opened from the events row -->
        <form v-else-if="joiningEvent" class="stack" data-test="join-event-form" @submit.prevent="joinEvent">
          <WordInput ref="eventName" v-model="eventWords" data-test="event-name-input" label="Join an event" placeholder="Event name"
            :invalid="!!eventError" @submit="joinEvent" />
          <div class="row">
            <button type="button" class="btn" data-test="cancel-event" @click="closeJoinEvent">Cancel</button>
            <button type="submit" class="btn primary grow" data-test="join-event">Join event</button>
          </div>
          <p v-if="eventError" data-test="event-name-error" role="alert" class="error">{{ eventError }}</p>
        </form>

        <template v-else>
          <!-- In the order people need them: back to the last room, a new one, then one someone else made -->
          <div class="stack">
            <button v-if="lastRoom" type="button" class="rejoin" data-test="rejoin" @click="$emit('join', lastRoom)">
              <span class="rejoin-over">Rejoin</span>
              <span class="rejoin-name">{{ spaced(lastRoom) }}</span>
              <PIcon name="send" :size="18" />
            </button>
            <button type="button" class="btn primary big" data-test="create-room" @click="startNaming('room')">New room</button>
            <!-- Nearby: the devices on this network show up on their own, no words to type -->
            <button type="button" class="nearby" data-test="open-nearby" @click="$emit('nearby')">
              <PIcon name="users" :size="20" />
              <span class="nearby-text"><b>Nearby</b><span>Devices on the same Wi-Fi, no words</span></span>
            </button>
          </div>

          <form class="stack" data-test="join-form" @submit.prevent="join">
            <WordInput v-model="typed" data-test="room-code-input" label="Or join a room" placeholder="Room name"
              :invalid="!!error" @submit="join" />
            <button type="submit" class="btn" :class="{ primary: typed.length }" data-test="join">Join</button>
            <p v-if="error" id="room-code-error" data-test="room-code-error" role="alert" class="error">{{ error }}</p>
          </form>
        </template>

        <!-- Events: one quiet row -->
        <footer v-if="!naming && !joiningEvent" class="events" data-test="event-row">
          <p class="events-line">
            <span class="events-label">Events</span>
            <button type="button" class="link" data-test="open-join-event" @click="openJoinEvent">Join one</button>
            <span aria-hidden="true">·</span>
            <button type="button" class="link" data-test="host-event" :disabled="hosting" @click="startNaming('event')">{{ hosting ? "Creating…" : "Host one" }}</button>
          </p>
          <p v-if="hostError" data-test="host-error" role="alert" class="error">{{ hostError }}</p>
          <a data-test="acceptable-use" class="fine" href="/acceptable-use.html" target="_blank" rel="noopener">Acceptable use</a>
        </footer>
      </div>
    </div>

    <button type="button" class="icon-btn settings" data-test="open-settings" aria-label="Settings" @click="$emit('settings')">
      <PIcon name="settings" :size="20" />
    </button>
  </main>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import { newRoomCode } from "../../../shared/roomCode";
import { normalizePhrase, phraseWords } from "../../../shared/phrase";
import PIcon from "../../ui/PIcon.vue";
import WordInput from "../../ui/WordInput.vue";
import StartBoard from "./StartBoard.vue";

const NAME_RULE = "1 to 6 words, no # / ? % \\.";

export default defineComponent({
  components: { PIcon, StartBoard, WordInput },
  props: {
    /** Why the last attempt to host an event failed, if it did. */
    hostError: { type: String, default: "" },
    /** True while an event is being created. */
    hosting: { type: Boolean, default: false },
    /** The last room this device joined, offered as Rejoin. */
    lastRoom: { type: String as PropType<string | null>, default: null },
    /** Opened from a home-screen shortcut: start naming a new room or event straight away. */
    startWith: { type: String as PropType<"room" | "event" | null>, default: null },
    /** A line about something shared from another app (where it will go, or that it failed). */
    note: { type: String, default: "" },
  },
  emits: {
    /** The normalized name of the room to open. */
    join: (name: string) => typeof name === "string",
    /** The normalized name of the event to host. */
    hostEvent: (name: string) => typeof name === "string",
    /** The normalized name of the event to open as an attendee. */
    joinEvent: (name: string) => typeof name === "string",
    settings: () => true,
    /** Show the devices on this network. */
    nearby: () => true,
  },
  data() {
    return {
      /** The words typed under Join a room. */
      typed: [] as string[],
      error: "",
      /** Naming a new room or event, or neither. */
      naming: null as "room" | "event" | null,
      nameWords: [] as string[],
      /** The random words last offered, to tell when they've been changed. */
      rolled: [] as string[],
      nameError: "",
      /** The words typed under Join an event. */
      eventWords: [] as string[],
      eventError: "",
      /** The event name box is open (from the events row). */
      joiningEvent: false,
    };
  },
  computed: {
    /** The name is still the random words offered. */
    suggested(): boolean {
      return this.nameWords.length === this.rolled.length && this.nameWords.every((w, i) => w === this.rolled[i]);
    },
  },
  mounted() {
    if (this.startWith) this.startNaming(this.startWith);
  },
  methods: {
    spaced(name: string): string {
      return phraseWords(name).join(" ");
    },
    /** The normalized name, or null with a terse reason. */
    check(words: string[]): string | null {
      return normalizePhrase(words.join(" "));
    },
    startNaming(kind: "room" | "event") {
      this.naming = kind;
      this.nameError = "";
      this.reroll();
      void this.$nextTick(() => (this.$refs.name as InstanceType<typeof WordInput> | undefined)?.focus());
    },
    openJoinEvent() {
      this.joiningEvent = true;
      this.eventError = "";
      void this.$nextTick(() => (this.$refs.eventName as InstanceType<typeof WordInput> | undefined)?.focus());
    },
    closeJoinEvent() {
      this.joiningEvent = false;
      this.eventWords = [];
      this.eventError = "";
    },
    reroll() {
      this.rolled = phraseWords(newRoomCode());
      this.nameWords = [...this.rolled];
      this.nameError = "";
    },
    submitName() {
      const name = this.check(this.nameWords);
      if (!name) {
        this.nameError = NAME_RULE;
        return;
      }
      this.nameError = "";
      if (this.naming === "event") this.$emit("hostEvent", name);
      else this.$emit("join", name);
    },
    joinEvent() {
      const name = this.check(this.eventWords);
      if (!name) {
        this.eventError = NAME_RULE;
        return;
      }
      this.eventError = "";
      this.$emit("joinEvent", name);
    },
    join() {
      const name = this.check(this.typed);
      if (!name) {
        this.error = NAME_RULE;
        return;
      }
      this.error = "";
      this.$emit("join", name);
    },
  },
});
</script>

<style scoped>
/* Phone: the board as a strip on top, the form under it. Wide: board on the left half, form on the right. */
.start {
  position: relative;
  min-height: 100%;
  display: flex;
  flex-direction: column;
}
.art {
  flex: none;
  height: 132px;
  padding: max(16px, env(safe-area-inset-top)) 24px 12px;
  border-bottom: 1px solid var(--pd-color-border-strong);
}
.side {
  flex: 1;
  display: flex;
}
.col {
  width: 100%;
  max-width: 420px;
  margin: 0 auto;
  padding: 28px 20px max(32px, env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 24px;
}
@media (min-width: 840px) {
  .start {
    flex-direction: row;
    height: 100%;
  }
  .art {
    width: 50%;
    height: auto;
    padding: 64px;
    border-bottom: 0;
    border-right: 1px solid var(--pd-color-border-strong);
    display: grid;
    place-items: center;
  }
  .art :deep(.start-board) {
    max-width: 520px;
    height: auto;
  }
  .side {
    width: 50%;
    overflow-y: auto;
  }
  .col {
    margin: auto;
    padding: 48px 40px;
  }
}
.head h1 {
  margin: 0;
  font-size: 34px;
  line-height: 1.1;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.tag {
  margin: 6px 0 0;
  color: var(--pd-color-text-secondary);
}
.stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.stack .fine {
  margin: 0;
}
.row {
  display: flex;
  gap: 8px;
}
.btn.grow {
  flex: 1;
}
/* Size only: the keycap look comes from design/controls.css. */
.btn {
  min-height: var(--pd-size-control, 44px);
  padding: 0 18px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
}
.btn.big {
  min-height: 52px;
  font-size: 17px;
}
/* New room isn't what Enter does here, so it doesn't show the ↵ hint primary keys carry. */
.start .btn.btn.big.primary::after {
  content: none;
}
.btn:disabled {
  opacity: 0.6;
  cursor: default;
}
/* Rejoin: the last room, as a card you can tap */
.nearby {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 52px;
  padding: 8px 14px;
  border: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface);
  color: var(--pd-color-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.nearby:hover {
  border-color: var(--pd-color-text);
}
.nearby-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.nearby-text b {
  font-family: var(--pd-font-display);
  font-weight: 700;
}
.nearby-text span {
  font-size: var(--pd-type-footnote-size, 13px);
  color: var(--pd-color-text-secondary);
}
.rejoin {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 2px 12px;
  padding: 12px 14px;
  border: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface);
  color: var(--pd-color-text);
  text-align: left;
  cursor: pointer;
}
.rejoin:hover {
  border-color: var(--pd-color-text);
}
.rejoin-over {
  grid-column: 1;
  font-family: var(--pd-font-display);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--pd-color-text-secondary);
}
.rejoin-name {
  grid-column: 1;
  font-family: var(--pd-font-display);
  font-size: 17px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.rejoin :deep(svg) {
  grid-column: 2;
  grid-row: 1 / span 2;
}
/* Events: one quiet line at the bottom */
.events {
  margin-top: 8px;
  padding-top: 16px;
  border-top: 1px solid var(--pd-color-border-subtle);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.events-line {
  margin: 0;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 10px;
  color: var(--pd-color-text-secondary);
}
.events-label {
  font-family: var(--pd-font-display);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  margin-right: 4px;
}
.link {
  min-height: 44px;
  padding: 0 2px;
  border: 0;
  background: none;
  color: var(--pd-color-text);
  font: inherit;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
.link:disabled {
  opacity: 0.6;
  cursor: default;
}
.fine {
  margin: 0;
  font-size: 13px;
  color: var(--pd-color-text-secondary);
}
.note {
  margin: 0 0 16px;
  padding: 8px 12px;
  border-left: 3px solid var(--pd-color-info, var(--pd-color-border-strong));
  background: var(--pd-color-surface-sunken);
  font-size: 14px;
  line-height: 20px;
}
.error {
  margin: 0;
  font-size: 14px;
  color: var(--pd-color-danger);
}
.settings {
  position: absolute;
  top: max(12px, env(safe-area-inset-top));
  right: 12px;
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  cursor: pointer;
}
</style>
