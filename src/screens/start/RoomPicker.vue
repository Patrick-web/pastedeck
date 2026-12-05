<template>
  <main class="start" :style="{ '--sig': SIG[way] }">
    <header class="top" data-test="start-header">
      <img class="logo" src="/favicon.svg" alt="" width="28" height="28" />
      <h1>Paste Deck</h1>
      <button v-if="lastRoom" type="button" class="rejoin rejoin-top" data-test="rejoin" @click="$emit('join', lastRoom)">
        <span class="rejoin-over">Last room</span>
        <span class="rejoin-name">{{ spaced(lastRoom) }}</span>
        <span class="rejoin-go">Rejoin <span aria-hidden="true">→</span></span>
      </button>
      <button type="button" class="icon-btn settings" data-test="open-settings" aria-label="Settings" @click="$emit('settings')">
        <PIcon name="settings" :size="20" />
      </button>
    </header>

    <div class="main">
      <!-- The board picks the way in. On phones it's a bar at the bottom, with Rejoin just above it. -->
      <div class="board-col pd-grid" :class="{ typing }">
        <button v-if="lastRoom" type="button" class="rejoin rejoin-dock" data-test="rejoin" @click="$emit('join', lastRoom)">
          <span class="rejoin-over">Last room</span>
          <span class="rejoin-name">{{ spaced(lastRoom) }}</span>
          <span class="rejoin-go">Rejoin <span aria-hidden="true">→</span></span>
        </button>
        <StartLanes v-model="way" :self-icon="selfIcon" panel-id="way-panel" />
      </div>

      <section id="way-panel" class="panel" role="tabpanel" :aria-labelledby="`way-${way}`" @focusin="onFocusIn"
        @focusout="onFocusOut">
        <p v-if="note" class="note" role="status" data-test="start-note">{{ note }}</p>
        <div class="panel-head">
          <span class="panel-icon" aria-hidden="true"><PIcon :name="ICON[way]" :size="26" /></span>
          <h2>{{ TITLE[way] }}</h2>
        </div>

        <!-- Naming a new room or event (random words to keep or change) -->
        <form v-if="naming === way" class="stack" data-test="new-name-form" @submit.prevent="submitName">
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
          <p v-if="naming === 'event' && hostError" data-test="host-error" role="alert" class="error">{{ hostError }}</p>
        </form>

        <template v-else-if="way === 'nearby'">
          <p class="lede">Open Paste Deck on your other devices while they're on the same Wi-Fi and they'll show up here.</p>
          <button type="button" class="btn primary big" data-test="open-nearby" @click="$emit('nearby')">Open Nearby</button>
          <p class="fine">Anyone else on the Wi-Fi gets a random name. You have to accept what they send before you see it.</p>
        </template>

        <template v-else-if="way === 'room'">
          <p class="lede">Use a room if your devices are on different networks. It gives you a name to type in on the other device.</p>
          <button type="button" class="btn big" :class="{ primary: !typed.length }" data-test="create-room" @click="startNaming('room')">New room</button>
          <form class="stack" data-test="join-form" @submit.prevent="join">
            <WordInput v-model="typed" data-test="room-code-input" label="Already have a room name?" placeholder="Room name"
              :invalid="!!error" @submit="join" />
            <div class="row">
              <button type="submit" class="btn grow" :class="{ primary: typed.length }" data-test="join">Join</button>
            <button v-if="scannable" type="button" class="btn" ref="scan" data-test="scan" aria-label="Scan a QR code" title="Scan a QR code"
              @click="scanning = true">
              <PIcon name="camera" :size="18" />
            </button>
            </div>
            <p v-if="error" id="room-code-error" data-test="room-code-error" role="alert" class="error">{{ error }}</p>
          </form>
        </template>

        <template v-else>
          <p class="lede">Share one feed with a whole audience, like at a talk or a class. Posts get deleted after the event.</p>
          <form class="stack" data-test="join-event-form" @submit.prevent="joinEvent">
            <WordInput v-model="eventWords" data-test="event-name-input" label="Have an event name?" placeholder="Event name"
              :invalid="!!eventError" @submit="joinEvent" />
            <div class="row">
              <button type="submit" class="btn grow" :class="{ primary: eventWords.length }" data-test="join-event">Join</button>
            <button v-if="scannable" type="button" class="btn" ref="scan" data-test="scan" aria-label="Scan a QR code" title="Scan a QR code"
              @click="scanning = true">
              <PIcon name="camera" :size="18" />
            </button>
            </div>
            <p v-if="eventError" data-test="event-name-error" role="alert" class="error">{{ eventError }}</p>
          </form>
          <button type="button" class="btn" data-test="host-event" :disabled="hosting" @click="startNaming('event')">
            {{ hosting ? "Creating…" : "Host your own" }}
          </button>
          <p v-if="hostError" data-test="host-error" role="alert" class="error">{{ hostError }}</p>
        </template>

        <a v-if="way === 'event'" data-test="acceptable-use" class="read" href="/acceptable-use.html" target="_blank" rel="noopener">
          Read acceptable use <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
        </a>
      </section>
    </div>
    <QrScanner v-if="scanning" @found="onScan" @close="closeScanner" />
  </main>
</template>

<script lang="ts">
import { defineAsyncComponent, defineComponent, type PropType } from "vue";
import { newRoomCode } from "../../../shared/roomCode";
import { normalizePhrase, phraseWords } from "../../../shared/phrase";
import { guessDeviceKind } from "../../room/device";
import PIcon from "../../ui/PIcon.vue";
import WordInput from "../../ui/WordInput.vue";
import type { IconName } from "../../ui/icons";
import { deviceIcon } from "../room/roomModel";
import { canScan } from "../../scan/camera";
import StartLanes, { SIG, type Way } from "./StartLanes.vue";

/** Something a phone opens its keyboard for. */
const isTextBox = (el: EventTarget | null) => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;

/** The visible height: on iPhones only the visual viewport shrinks for the keyboard. */
const viewHeight = () => window.visualViewport?.height ?? window.innerHeight;
/** Less shrinking than this is the browser's toolbar, not a keyboard. */
const KEYBOARD_MIN = 150;

const NAME_RULE = "1 to 6 words, no # / ? % \\.";
const TITLE: Record<Way, string> = { nearby: "Nearby", room: "Room", event: "Events" };
const ICON: Record<Way, IconName> = { nearby: "wifi", room: "lock", event: "users" };

export default defineComponent({
  // The scanner (and the QR reader it loads) downloads the first time Scan is tapped.
  components: { PIcon, StartLanes, WordInput, QrScanner: defineAsyncComponent(() => import("../../ui/QrScanner.vue")) },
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
    /** Open a scanned Paste Deck link: its #fragment (a room, an event or Nearby), already checked. */
    openLink: (hash: string) => hash.startsWith("#"),
  },
  setup: () => ({ SIG, TITLE, ICON }),
  data() {
    return {
      /** The way in that's picked: Nearby first, or where a shortcut or a failed host left off. */
      way: (this.startWith ?? (this.hostError ? "event" : "nearby")) as Way,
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
      /** A name box has focus, so a phone's keyboard is up: the bottom bar steps aside. */
      typing: false,
      /** The view's height with no keyboard up. */
      fullHeight: 0,
      /** This device can scan QR codes (a touch screen with a camera). */
      scannable: canScan(),
      /** The QR scanner is open. */
      scanning: false,
    };
  },
  computed: {
    /** The name is still the random words offered. */
    selfIcon(): "phone" | "tablet" | "laptop" {
      return deviceIcon(guessDeviceKind(navigator.userAgent));
    },
    suggested(): boolean {
      return this.nameWords.length === this.rolled.length && this.nameWords.every((w, i) => w === this.rolled[i]);
    },
  },
  mounted() {
    if (this.startWith) this.startNaming(this.startWith);
    this.fullHeight = viewHeight();
    (window.visualViewport ?? window).addEventListener("resize", this.onResize);
  },
  beforeUnmount() {
    (window.visualViewport ?? window).removeEventListener("resize", this.onResize);
  },
  methods: {
    closeScanner() {
      this.scanning = false;
      void this.$nextTick(() => (this.$refs.scan as HTMLButtonElement | undefined)?.focus());
    },
    onScan(hash: string) {
      this.scanning = false;
      this.$emit("openLink", hash);
    },
    onFocusIn(event: FocusEvent) {
      this.typing = isTextBox(event.target);
      if (this.typing) this.fullHeight = Math.max(this.fullHeight, viewHeight());
    },
    /**
     * The keyboard closed (Android's back gesture) or opened again without focus moving: the
     * view grew back to full height, or shrank, while a box still has focus.
     */
    onResize() {
      if (!isTextBox(document.activeElement) || !this.$el.contains(document.activeElement)) return;
      this.typing = viewHeight() < this.fullHeight - KEYBOARD_MIN;
    },
    /** Focus moving to another box (the next word) keeps the bar hidden; anywhere else brings it back. */
    onFocusOut(event: FocusEvent) {
      this.typing = isTextBox(event.relatedTarget);
    },
    spaced(name: string): string {
      return phraseWords(name).join(" ");
    },
    /** The normalized name, or null with a terse reason. */
    check(words: string[]): string | null {
      return normalizePhrase(words.join(" "));
    },
    startNaming(kind: "room" | "event") {
      this.naming = kind;
      this.way = kind;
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
/* Wide: header, then the board (left) and the picked way's panel (right). Tall tablets: board above.
   Phones: the panel, with the three ways as a bar at the bottom and Rejoin just above it. */
.start {
  min-height: 100%;
  display: flex;
  flex-direction: column;
}
.top {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: max(12px, env(safe-area-inset-top)) 16px 12px 24px;
  border-bottom: 1px solid var(--pd-color-border-strong);
}
.logo {
  flex: none;
}
h1 {
  margin: 0 auto 0 0;
  flex: none;
  white-space: nowrap;
  font-size: 20px;
  font-weight: 700;
}
.rejoin {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 44px;
  min-width: 0;
  padding: 0 14px;
  border: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface);
  color: var(--pd-color-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
/* Pressed: the same feedback for a finger, the moment it lands */
.rejoin:active {
  border-color: var(--pd-color-text);
}
@media (hover: hover) and (pointer: fine) {
  .rejoin:hover {
    border-color: var(--pd-color-text);
  }
}
.rejoin-top {
  max-width: min(440px, 60%);
}
.rejoin-over {
  flex: none;
  font-size: 13px;
  color: var(--pd-color-text-secondary);
}
.rejoin-name {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--pd-font-display);
  font-weight: 700;
}
.rejoin-go {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 700;
}
.rejoin-dock {
  display: none;
}
.settings {
  flex: none;
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.main {
  flex: 1;
  display: grid;
  grid-template-columns: 1.1fr 1fr;
}
.board-col {
  display: grid;
  place-items: center;
  padding: 48px;
  border-right: 1px solid var(--pd-color-border-strong);
}
.panel {
  align-self: center;
  justify-self: center;
  width: min(440px, 100% - 64px);
  margin: 48px 0;
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.panel-head {
  display: flex;
  align-items: center;
  gap: 16px;
}
.panel-icon {
  flex: none;
  width: 52px;
  height: 52px;
  display: grid;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--sig) 60%, transparent);
  background: color-mix(in srgb, var(--sig) 12%, var(--pd-color-surface));
  color: var(--sig);
}
h2 {
  margin: 0;
  font-size: 40px;
  line-height: 1.05;
  font-weight: 700;
}
.lede {
  margin: 0;
  font-size: 17px;
  line-height: 1.45;
}
/* The picked way's colour, see-through, on its main key */
.panel .btn.btn.btn.primary {
  background: color-mix(in srgb, var(--sig) 22%, var(--pd-color-surface));
  border-color: var(--sig);
  color: var(--pd-color-text);
}
.read {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  align-self: flex-start;
  min-height: 44px;
  color: var(--pd-color-text-secondary);
  font-size: 14px;
}
/* Pressed: the same feedback for a finger, the moment it lands */
.read:active {
  color: var(--pd-color-text);
}
@media (hover: hover) and (pointer: fine) {
  .read:hover {
    color: var(--pd-color-text);
  }
}

@media (max-width: 1000px) and (min-width: 761px) and (orientation: landscape) {
  h2 {
    font-size: 32px;
  }
  .board-col {
    padding: 32px;
  }
}
@media (min-width: 761px) and (orientation: portrait) {
  .main {
    grid-template-columns: 1fr;
    grid-template-rows: auto 1fr;
  }
  .board-col {
    border-right: 0;
    border-bottom: 1px solid var(--pd-color-border-strong);
    padding: 32px 24px;
  }
  .panel {
    align-self: start;
    width: min(520px, 100% - 48px);
  }
}
@media (max-width: 760px) {
  .top {
    padding: max(10px, env(safe-area-inset-top)) 8px 10px 16px;
  }
  .rejoin-top {
    display: none;
  }
  .main {
    display: flex;
    flex-direction: column;
  }
  .panel {
    order: 1;
    flex: 1;
    width: auto;
    margin: 24px 16px;
    align-self: stretch;
  }
  h2 {
    font-size: 32px;
  }
  .board-col {
    order: 2;
    position: sticky;
    bottom: 0;
    z-index: 2;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 10px 12px max(10px, env(safe-area-inset-bottom));
    border-right: 0;
    border-top: 1px solid var(--pd-color-border-strong);
    background-color: var(--pd-color-bg);
  }
  .rejoin-dock {
    display: flex;
    width: 100%;
  }
  /* While a name is typed the keyboard is up, and a bar stuck to the bottom would sit on the field
     (it rides above the keyboard). Phone apps hide their tab bar then too. */
  .board-col.typing {
    display: none;
  }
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
.fine {
  margin: 0;
  font-size: 13px;
  color: var(--pd-color-text-secondary);
}
.note {
  margin: 0 0 16px;
  padding: 8px 12px;
  background: var(--pd-color-surface-sunken);
  font-size: 14px;
  line-height: 20px;
}
.error {
  margin: 0;
  font-size: 14px;
  color: var(--pd-color-danger);
}
.rejoin-name {
  text-transform: capitalize;
}
</style>
