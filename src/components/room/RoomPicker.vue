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
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import { newRoomCode, normalizeRoomCode } from "../../../shared/roomCode";

export default defineComponent({
  emits: {
    join: (code: string) => typeof code === "string",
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
