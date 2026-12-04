<template>
  <div :class="['paste-box text-paste flex flex-col items-center gap-2']">
    <textarea v-model="pasteText" placeholder="Paste or Write text..."
      class="w-full h-full outline-none p-4 font-light bg-primary-light rounded-2xl"></textarea>
    <p v-if="clipboardError" data-test="clipboard-error" role="status" class="text-sm px-3 py-1 rounded-full bg-red-200">
      Couldn't read the clipboard. Paste into the box instead (Ctrl+V or long-press).
    </p>
  </div>
  <button class="z-5 rounded-xl hover:rounded-[40px] bg-app-bg absolute top-6 right-6 w-10 h-10 drop-shadow"
    data-test="paste-clipboard" @click="pasteClipboard">
    <img class="w-3 icon m-auto" src="../../assets/paste-icon.png" alt="paste icon" />
  </button>
</template>

<script lang="ts">
import { defineComponent, inject } from "vue";
import { buildTextPaste } from "../../pastes/build";
import { sendPaste } from "../../pastes/send";
import type { SendResult } from "../../pastes/types";
import { PASTE_CHANNEL } from "../../room/channel";

export default defineComponent({
  setup() {
    // A getter for the current room; returns undefined outside a room.
    return { channel: inject(PASTE_CHANNEL, () => undefined) };
  },
  data() {
    return {
      pasteText: "",
      clipboardError: false,
    };
  },
  methods: {
    async pasteClipboard() {
      try {
        this.pasteText = (await navigator.clipboard.readText()).trim();
        this.clipboardError = false;
      } catch {
        this.clipboardError = true;
      }
    },
    /** Sends the text. Returns "sent", or why nothing was sent. */
    async emitText(): Promise<SendResult> {
      const built = buildTextPaste("text", this.pasteText);
      if (!built.paste) return built.error;
      const result = await sendPaste(this.channel(), built.paste);
      if (result === "sent") this.pasteText = "";
      return result;
    },
  },
});
</script>

<style lang="scss" scoped></style>
