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

<script>
import { buildTextPaste } from "../../pastes/build.js";
import { sendPaste } from "../../pastes/send.js";

export default {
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
        }
      );
    },
    /** Sends the code. Returns "sent", "empty" or "not-connected". */
    async emitCode() {
      const { paste, error } = buildTextPaste("code", this.pasteCode);
      if (error) return error;
      const result = sendPaste(window.socket, paste);
      if (result === "sent") this.pasteCode = "";
      return result;
    },
  },
};
</script>

<style lang="scss" scoped></style>
