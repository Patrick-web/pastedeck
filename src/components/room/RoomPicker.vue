<template>
  <div class="w-full max-w-md bg-base-color rounded-3xl shadow-xl shadow-black/10 p-6 sm:p-8 flex flex-col gap-6">
    <div class="flex flex-col gap-2">
      <h1 class="text-2xl font-bold">Paste Deck</h1>
      <p class="text-sm opacity-70">
        Send text and code between your devices. Put them in the same room: create one here, then join it from the
        other device with the same four words.
      </p>
    </div>

    <button data-test="create-room" type="button"
      class="bg-standout-bg rounded-2xl py-3 font-semibold hover:scale-[1.02] active:scale-95" @click="create">
      Create a room
    </button>

    <form class="flex flex-col gap-2" @submit.prevent="join">
      <label for="room-code" class="text-sm font-medium">Or join one</label>
      <div class="flex gap-2">
        <input id="room-code" v-model="typed" data-test="room-code-input" type="text" autocomplete="off"
          autocapitalize="none" spellcheck="false" placeholder="maple river tiger cloud"
          class="flex-1 min-w-0 bg-primary-color rounded-2xl px-4 py-3 outline-none focus:ring-2 ring-btn-color"
          :aria-invalid="error ? 'true' : undefined" aria-describedby="room-code-error" />
        <button type="submit" class="bg-btn-color rounded-2xl px-5 font-semibold hover:scale-[1.02] active:scale-95">
          Join
        </button>
      </div>
      <p v-if="error" id="room-code-error" data-test="room-code-error" role="alert" class="text-sm text-red-700">
        {{ error }}
      </p>
    </form>

    <div class="flex flex-col gap-2 border-t border-black/10 pt-5">
      <p class="text-sm opacity-70">
        Sharing with an audience? Host an event: attendees scan a QR code and get everything you post, even if they
        join late. It's encrypted in your browser and deleted 24 hours after the event.
      </p>
      <button data-test="host-event" type="button" :disabled="hosting"
        class="bg-primary-light rounded-2xl py-3 font-semibold hover:scale-[1.02] active:scale-95 disabled:opacity-60"
        @click="$emit('hostEvent')">
        {{ hosting ? "Creating…" : "Host an event" }}
      </button>
      <p class="text-xs opacity-70">
        Hosting means you agree to the
        <a data-test="acceptable-use" href="/acceptable-use.html" target="_blank" rel="noopener" class="underline">acceptable-use rules</a>.
      </p>
      <p v-if="hostError" data-test="host-error" role="alert" class="text-sm text-red-700">{{ hostError }}</p>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import { newRoomCode, normalizeRoomCode } from "../../../shared/roomCode";

export default defineComponent({
  props: {
    /** Why the last attempt to host an event failed, if it did. */
    hostError: { type: String, default: "" },
    /** True while an event is being created. */
    hosting: { type: Boolean, default: false },
  },
  emits: {
    join: (code: string) => typeof code === "string",
    hostEvent: () => true,
  },
  data() {
    return {
      typed: "",
      error: "",
    };
  },
  methods: {
    create() {
      this.$emit("join", newRoomCode());
    },
    join() {
      const code = normalizeRoomCode(this.typed);
      if (!code) {
        this.error = "That isn't a room code. A room code is four words, like maple river tiger cloud.";
        return;
      }
      this.error = "";
      this.$emit("join", code);
    },
  },
});
</script>
