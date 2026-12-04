<template>
  <main class="start">
    <header class="head">
      <h1>Paste Deck</h1>
      <p class="tag">Send anything between your devices.</p>
    </header>

    <PList class="actions" label="Start">
      <PListItem v-if="lastRoom" as="button" data-test="rejoin" overline="Rejoin" :title="words(lastRoom)" @select="$emit('join', lastRoom)">
        <template #leading><PIcon name="send" :size="18" /></template>
      </PListItem>
      <PListItem as="button" data-test="create-room" title="New room" @select="create">
        <template #leading><PIcon name="plus" :size="18" /></template>
      </PListItem>
    </PList>

    <form class="join" @submit.prevent="join">
      <label for="room-code" class="pd-label eyebrow">Join a room</label>
      <div class="row">
        <input id="room-code" v-model="typed" data-test="room-code-input" type="text" autocomplete="off" autocapitalize="none"
          spellcheck="false" placeholder="maple river tiger cloud" :aria-invalid="error ? 'true' : undefined"
          aria-describedby="room-code-error" />
        <button type="submit" class="btn">Join</button>
      </div>
      <p v-if="error" id="room-code-error" data-test="room-code-error" role="alert" class="error">{{ error }}</p>
    </form>

    <section class="event" aria-labelledby="event-title">
      <h2 id="event-title" class="pd-label eyebrow">Event</h2>
      <button data-test="host-event" type="button" class="btn wide" :disabled="hosting" @click="$emit('hostEvent')">
        <PIcon name="users" :size="18" />{{ hosting ? "Creating…" : "Host an event" }}
      </button>
      <a data-test="acceptable-use" class="fine" href="/acceptable-use.html" target="_blank" rel="noopener">Acceptable use</a>
      <p v-if="hostError" data-test="host-error" role="alert" class="error">{{ hostError }}</p>
    </section>

    <button type="button" class="settings" data-test="open-settings" aria-label="Settings" @click="$emit('settings')">
      <PIcon name="settings" :size="20" />
    </button>
  </main>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import { newRoomCode, normalizeRoomCode } from "../../../shared/roomCode";
import PIcon from "../../ui/PIcon.vue";
import PList from "../../ui/PList.vue";
import PListItem from "../../ui/PListItem.vue";

export default defineComponent({
  components: { PIcon, PList, PListItem },
  props: {
    /** Why the last attempt to host an event failed, if it did. */
    hostError: { type: String, default: "" },
    /** True while an event is being created. */
    hosting: { type: Boolean, default: false },
    /** The last room this device joined, offered as Rejoin. */
    lastRoom: { type: String as PropType<string | null>, default: null },
  },
  emits: {
    join: (code: string) => typeof code === "string",
    hostEvent: () => true,
    settings: () => true,
  },
  data() {
    return {
      typed: "",
      error: "",
    };
  },
  methods: {
    words(code: string): string {
      return code.replace(/-/g, " ");
    },
    create() {
      this.$emit("join", newRoomCode());
    },
    join() {
      const code = normalizeRoomCode(this.typed);
      if (!code) {
        this.error = "Not a room code: four words, like maple river tiger cloud.";
        return;
      }
      this.error = "";
      this.$emit("join", code);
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
input {
  flex: 1;
  min-width: 0;
  min-height: var(--pd-size-control, 44px);
  padding: 0 12px;
  border: 1px solid var(--pd-color-border);
  background: var(--pd-color-surface-sunken);
}
input:focus {
  outline: none;
  border-color: var(--pd-color-border-strong);
}
.btn {
  min-height: var(--pd-size-control, 44px);
  padding: 0 18px;
  border: 1px solid var(--pd-color-text);
  background: var(--pd-color-text);
  color: var(--pd-color-bg);
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
}
.btn.wide {
  width: 100%;
  background: transparent;
  color: var(--pd-color-text);
  border-color: var(--pd-color-border);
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
.fine {
  font-size: 13px;
  color: var(--pd-color-text-secondary);
}
.error {
  margin: 8px 0 0;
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
  border: 0;
  background: none;
  color: var(--pd-color-text-secondary);
  cursor: pointer;
}
</style>
