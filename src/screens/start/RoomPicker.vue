<template>
  <main class="start">
    <header class="head">
      <h1>Paste Deck</h1>
      <p class="tag">Send anything between your devices.</p>
    </header>

    <form v-if="naming" class="naming" data-test="new-name-form" @submit.prevent="submitName">
      <WordInput ref="name" v-model="nameWords" data-test="new-name" :label="naming === 'room' ? 'New room' : 'Host an event'"
        :invalid="!!nameError" @submit="submitName" />
      <p v-if="suggested" class="fine" data-test="name-hint">Random words. Type your own, or keep them.</p>
      <div class="row">
        <button type="button" class="btn" data-test="reroll" aria-label="New random words" @click="reroll">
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

    <template v-else>
      <PList class="actions" label="Start">
        <PListItem v-if="lastRoom" as="button" data-test="rejoin" overline="Rejoin" :title="spaced(lastRoom)" @select="$emit('join', lastRoom)">
          <template #leading><PIcon name="send" :size="18" /></template>
        </PListItem>
        <PListItem as="button" data-test="create-room" title="New room" @select="startNaming('room')">
          <template #leading><PIcon name="plus" :size="18" /></template>
        </PListItem>
      </PList>

      <form class="join" data-test="join-form" @submit.prevent="join">
        <WordInput v-model="typed" data-test="room-code-input" label="Join a room" placeholder="Room name"
          :invalid="!!error" @submit="join" />
        <div class="row">
          <button type="submit" class="btn grow" :class="{ primary: typed.length }" data-test="join">Join</button>
        </div>
        <p v-if="error" id="room-code-error" data-test="room-code-error" role="alert" class="error">{{ error }}</p>
      </form>

      <section class="event" aria-labelledby="event-title">
        <h2 id="event-title" class="pd-label eyebrow">Event</h2>
        <form class="join" data-test="join-event-form" @submit.prevent="joinEvent">
          <WordInput v-model="eventWords" data-test="event-name-input" label="Join an event" placeholder="Event name"
            :invalid="!!eventError" @submit="joinEvent" />
          <div class="row">
            <button type="submit" class="btn grow" :class="{ primary: eventWords.length }" data-test="join-event">Join event</button>
          </div>
          <p v-if="eventError" data-test="event-name-error" role="alert" class="error">{{ eventError }}</p>
        </form>
        <button data-test="host-event" type="button" class="btn wide" :disabled="hosting" @click="startNaming('event')">
          <PIcon name="users" :size="18" />{{ hosting ? "Creating…" : "Host an event" }}
        </button>
        <a data-test="acceptable-use" class="fine" href="/acceptable-use.html" target="_blank" rel="noopener">Acceptable use</a>
        <p v-if="hostError" data-test="host-error" role="alert" class="error">{{ hostError }}</p>
      </section>
    </template>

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
import PList from "../../ui/PList.vue";
import PListItem from "../../ui/PListItem.vue";

const NAME_RULE = "1 to 6 words, no # / ? % \\.";

export default defineComponent({
  components: { PIcon, PList, PListItem, WordInput },
  props: {
    /** Why the last attempt to host an event failed, if it did. */
    hostError: { type: String, default: "" },
    /** True while an event is being created. */
    hosting: { type: Boolean, default: false },
    /** The last room this device joined, offered as Rejoin. */
    lastRoom: { type: String as PropType<string | null>, default: null },
  },
  emits: {
    /** The normalized name of the room to open. */
    join: (name: string) => typeof name === "string",
    /** The normalized name of the event to host. */
    hostEvent: (name: string) => typeof name === "string",
    /** The normalized name of the event to open as an attendee. */
    joinEvent: (name: string) => typeof name === "string",
    settings: () => true,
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
    };
  },
  computed: {
    /** The name is still the random words offered. */
    suggested(): boolean {
      return this.nameWords.length === this.rolled.length && this.nameWords.every((w, i) => w === this.rolled[i]);
    },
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
.start {
  position: relative;
  width: 100%;
  max-width: 420px;
  margin: 0 auto;
  min-height: 100%;
  padding: max(48px, env(safe-area-inset-top)) 20px max(32px, env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 28px;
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
.actions {
  border-top: 1px solid var(--pd-color-border-strong);
  border-bottom: 1px solid var(--pd-color-border-strong);
}
.actions :deep(.p-title) {
  font-weight: 600;
}
.eyebrow {
  display: block;
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--pd-color-text-secondary);
}
.row {
  display: flex;
  gap: 8px;
}
.naming,
.join {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.naming .fine {
  margin: 0;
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
.btn.wide {
  width: 100%;
}
.btn:disabled {
  opacity: 0.6;
  cursor: default;
}
.event {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 20px;
  border-top: 1px solid var(--pd-color-border-subtle);
}
.event h2 {
  margin: 0;
}
/* Join first, hosting under it, with a gap between the two. */
.event .join {
  margin-bottom: 10px;
}
.fine {
  font-size: 13px;
  color: var(--pd-color-text-secondary);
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
