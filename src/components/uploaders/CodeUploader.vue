<template>
  <div class="paste-box code-paste flex flex-col items-center gap-2">
    <textarea
      v-model="pasteCode"
      placeholder="paste or write code..."
      class="w-full h-full outline-none p-2 font-light bg-primary-light rounded-2xl"
    ></textarea>
  </div>
  <button
    class="z-5 rounded-xl hover:rounded-[40px] bg-app-bg absolute top-3 right-6 p-3 drop-shadow"
    @click="pasteClipboard"
  >
    <img
      class="w-[20px] icon"
      src="../../assets/paste-icon.png"
      alt="paste icon"
    />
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
      pasteCode: "",
    };
  },
  methods: {
    pasteClipboard() {
      navigator.clipboard.readText().then(
        (clipText) => {
          this.pasteCode = clipText.trim();
        },
        (err) => {
          alert(err);
        },
      );
    },
    /** Sends the code. Returns "sent", or why nothing was sent. */
    async emitCode(): Promise<SendResult> {
      const built = buildTextPaste("code", this.pasteCode);
      if (!built.paste) return built.error;
      const result = await sendPaste(this.channel(), built.paste);
      if (result === "sent") this.pasteCode = "";
      return result;
    },
  },
});
</script>

<style lang="scss" scoped></style>
